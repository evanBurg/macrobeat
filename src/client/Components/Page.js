import React from "react";
import { Heading, Avatar, Box } from "./ui";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import { avatarUrl } from "./avatar";

const styles = {
  container: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    height: "100%",
    justifyContent: "flex-start",
    paddingBottom: 70,
    overflowX: 'hidden'
  },
  row: {
    display: "flex",
    flexDirection: "row",
    width: "100%",
    justifyContent: "space-between",
    verticalAlign: "middle",
    alignItems: "center"
  }
};

const Row = props => {
  return <div style={{ ...styles.row, ...props.style }}>{props.children}</div>;
};

const Page = props => {
  return (
    <AppContext.Consumer>
      {context => (
        <div style={{ ...styles.container, ...props.style }}>
          <Row>
            <Box
              display="flex"
              flex="grow"
              justifyContent="between"
              paddingY={5}
              paddingX={6}
            >
              <Heading size="sm">{props.heading}</Heading>
              {context.loading ? (
                <Loader type="semi-circle-spin" color="black" />
              ) : (
                <div onClick={() => context.settingsOpen(true)}>
                  <Avatar
                    size="md"
                    name="User"
                    src={avatarUrl(context.User.id, context.User.avatarVersion)}
                  />
                </div>
              )}
            </Box>
          </Row>
          {props.children}
        </div>
      )}
    </AppContext.Consumer>
  );
};

export { Row, Page };

export default Page;
